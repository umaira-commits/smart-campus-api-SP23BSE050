const http = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const User = require('../src/models/User');
const ServiceRequest = require('../src/models/ServiceRequest');
const { canTransition, STATUSES } = require('../src/utils/workflow');
const { connectTestDb, clearDb, disconnectTestDb, createUser, tokenFor } = require('./helpers');

let admin, owner, other, ownedRequest;
const validBody = { category: 'IT Support', description: 'The lab computer will not start' };
const auth = (user) => 'Bearer ' + tokenFor(user);
const base = '/api/requests';
const stats = base + '/stats/unresolved-by-category';

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
beforeEach(async () => {
  await clearDb();
  [admin, owner, other] = await Promise.all([
    createUser({ email: 'admin@test.edu', role: 'admin' }),
    createUser({ email: 'owner@test.edu' }),
    createUser({ email: 'other@test.edu' }),
  ]);
  ownedRequest = await ServiceRequest.create({ ...validBody, createdBy: owner._id });
});

test('registration, login and me never expose passwords and registration stays student', async () => {
  const payload = { name: 'New Student', email: 'new@test.edu', password: 'Passw0rd!', role: 'admin' };
  const reg = await http(app).post('/api/auth/register').send(payload);
  expect(reg.status).toBe(201);
  expect(reg.body.user.role).toBe('student');
  expect(reg.body.user.password).toBeUndefined();

  const login = await http(app).post('/api/auth/login').send(payload);
  expect(login.status).toBe(200);
  expect(login.body.user.password).toBeUndefined();
  const me = await http(app).get('/api/auth/me').set('Authorization', 'Bearer ' + login.body.token);
  expect(me.status).toBe(200);
  expect(me.body.user.password).toBeUndefined();
  expect((await User.findOne({ email: payload.email })).password).not.toBe(payload.password);
  expect((await http(app).post('/api/auth/register').send(payload)).status).toBe(409);
  expect((await http(app).post('/api/auth/login').send({ ...payload, password: 'wrong' })).status).toBe(401);
  expect((await http(app).post('/api/auth/register').send({})).status).toBe(400);
  expect((await http(app).post('/api/auth/login').send({})).status).toBe(400);
  expect((await http(app).get('/api/auth/me')).status).toBe(401);
});

test('administrator-only endpoints reject both students', async () => {
  for (const user of [owner, other]) {
    expect((await http(app).get(stats).set('Authorization', auth(user))).status).toBe(403);
    expect((await http(app).patch(base + '/' + ownedRequest.id + '/assign')
      .set('Authorization', auth(user)).send({ assignedTo: 'IT desk' })).status).toBe(403);
    expect((await http(app).patch(base + '/' + ownedRequest.id + '/status')
      .set('Authorization', auth(user)).send({ status: 'Assigned' })).status).toBe(403);
  }
  expect((await ServiceRequest.findById(ownedRequest.id)).status).toBe('Submitted');
  expect((await http(app).get(stats).set('Authorization', auth(admin))).status).toBe(200);
});

test('only owner or admin can view one request and list results are scoped', async () => {
  const url = base + '/' + ownedRequest.id;
  for (const user of [owner, admin]) {
    const read = await http(app).get(url).set('Authorization', auth(user));
    expect(read.status).toBe(200);
    expect(read.body.request._id).toBe(ownedRequest.id);
  }
  expect((await http(app).get(url).set('Authorization', auth(other))).status).toBe(403);
  for (const [user, count] of [[owner, 1], [other, 0], [admin, 1]]) {
    const list = await http(app).get(base).set('Authorization', auth(user));
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(count);
    expect(list.body.data).toHaveLength(count);
  }
});

test('create validates input and records the authenticated user', async () => {
  for (const user of [admin, owner, other]) {
    const res = await http(app).post(base).set('Authorization', auth(user))
      .send({ ...validBody, createdBy: admin.id, status: 'Closed' });
    expect(res.status).toBe(201);
    expect(res.body.request.createdBy).toBe(user.id);
    expect(res.body.request.status).toBe('Submitted');
    expect(res.body.request.priority).toBe('Medium');
  }
  for (const body of [{}, { ...validBody, category: 'Invalid' }, { ...validBody, priority: 'Invalid' }, { ...validBody, description: 'x'.repeat(1001) }]) {
    const res = await http(app).post(base).set('Authorization', auth(owner)).send(body);
    expect(res.status).toBe(400);
    expect(res.body.stack).toBeUndefined();
  }
});

test('edit and delete enforce ownership and Submitted status', async () => {
  const url = base + '/' + ownedRequest.id;
  expect((await http(app).put(url).set('Authorization', auth(other)).send({ priority: 'High' })).status).toBe(403);
  expect((await http(app).delete(url).set('Authorization', auth(other))).status).toBe(403);
  const edit = await http(app).put(url).set('Authorization', auth(owner)).send({ priority: 'High', status: 'Closed' });
  expect(edit.status).toBe(200);
  expect(edit.body.request.priority).toBe('High');
  expect(edit.body.request.status).toBe('Submitted');
  const assigned = await http(app).patch(url + '/assign').set('Authorization', auth(admin)).send({ assignedTo: 'IT desk' });
  expect(assigned.status).toBe(200);
  expect(assigned.body.request.status).toBe('Assigned');
  expect((await http(app).put(url).set('Authorization', auth(owner)).send({ priority: 'Low' })).status).toBe(409);
  expect((await http(app).delete(url).set('Authorization', auth(owner))).status).toBe(409);
  expect((await http(app).put(url).set('Authorization', auth(admin)).send({ priority: 'Low' })).status).toBe(200);
  expect((await http(app).delete(url).set('Authorization', auth(admin))).status).toBe(204);
  const newRequest = await ServiceRequest.create({ ...validBody, createdBy: owner._id });
  expect((await http(app).delete(base + '/' + newRequest.id).set('Authorization', auth(owner))).status).toBe(204);
});

test('workflow allows precisely one forward step for every status pair', () => {
  for (const [i, from] of STATUSES.entries()) {
    for (const [j, to] of STATUSES.entries()) {
      expect(canTransition(from, to)).toBe(j === i + 1);
    }
  }
  expect(canTransition('Invalid', 'Submitted')).toBe(false);
});

test('admin status endpoint rejects skipped, repeated and backward statuses', async () => {
  const url = base + '/' + ownedRequest.id + '/status';
  const patch = (status) => http(app).patch(url).set('Authorization', auth(admin)).send({ status });
  expect((await patch('Resolved')).status).toBe(400);
  expect((await patch('Submitted')).status).toBe(400);
  expect((await patch('bad')).status).toBe(400);
  for (const status of STATUSES.slice(1)) {
    const res = await patch(status);
    expect(res.status).toBe(200);
    expect(res.body.request.status).toBe(status);
  }
  expect((await patch('Resolved')).status).toBe(400);
  expect((await http(app).patch(base + '/' + ownedRequest.id + '/assign')
    .set('Authorization', auth(admin)).send({ assignedTo: 'IT desk' })).status).toBe(400);
});

test('statistics count the three open statuses, in alphabetical category order', async () => {
  await ServiceRequest.insertMany(STATUSES.map(status => ({
    createdBy: other._id, category: 'Library', description: 'Test request in ' + status, status,
  })));
  const res = await http(app).get(stats).set('Authorization', auth(admin));
  expect(res.status).toBe(200);
  expect(res.body.data).toEqual([{ category: 'IT Support', count: 1 }, { category: 'Library', count: 3 }]);
});

test('list filters, pagination and bounds work', async () => {
  await ServiceRequest.create({ createdBy: owner._id, category: 'Library', description: 'Library card issue', status: 'Assigned' });
  const list = (query) => http(app).get(base).query(query).set('Authorization', auth(owner));
  expect((await list({ category: 'Library' })).body.total).toBe(1);
  expect((await list({ status: 'Assigned' })).body.total).toBe(1);
  expect((await list({ page: 2, limit: 1 })).body).toMatchObject({ page: 2, limit: 1, total: 2 });
  expect((await list({ limit: 999 })).body.limit).toBe(50);
  expect((await list({ category: 'unknown' })).status).toBe(400);
  expect((await list({ status: 'unknown' })).status).toBe(400);
});

test('invalid IDs give safe 400 responses; valid missing IDs give 404', async () => {
  const missing = new mongoose.Types.ObjectId().toString();
  const operations = [
    ['get', '', null], ['put', '', { priority: 'High' }], ['delete', '', null],
    ['patch', '/status', { status: 'Assigned' }], ['patch', '/assign', { assignedTo: 'IT desk' }],
  ];
  for (const [method, suffix, body] of operations) {
    for (const [id, code] of [['bad-id', 400], [missing, 404]]) {
      let req = http(app)[method](base + '/' + id + suffix).set('Authorization', auth(admin));
      if (body) req = req.send(body);
      const response = await req;
      expect(response.status).toBe(code);
      expect(response.body).toEqual({ message: expect.any(String) });
    }
  }
});

test('protected endpoints reject a missing or invalid token', async () => {
  const url = base + '/' + ownedRequest.id;
  const endpoints = [
    ['get', '/api/auth/me'], ['get', base], ['post', base], ['get', stats],
    ['get', url], ['put', url], ['delete', url], ['patch', url + '/status'], ['patch', url + '/assign'],
  ];
  for (const [method, path] of endpoints) {
    expect((await http(app)[method](path)).status).toBe(401);
    expect((await http(app)[method](path).set('Authorization', 'Bearer invalid')).status).toBe(401);
  }
});

test('email uniqueness is defined once and still enforced', async () => {
  const emailIndexes = User.schema.indexes().filter(([keys]) => keys.email === 1);
  expect(emailIndexes).toHaveLength(1);
  expect(emailIndexes[0][1].unique).toBe(true);
  await User.init();
  await expect(createUser({ email: owner.email })).rejects.toMatchObject({ code: 11000 });
});

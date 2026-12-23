const request = require('supertest');
const app = require('../src/app');
const { connectTestDb, clearDb, disconnectTestDb } = require('./helpers');

beforeAll(connectTestDb);
beforeEach(clearDb);
afterAll(disconnectTestDb);

describe('smoke tests', () => {
  test('health check responds', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
  });

  test('a student can register, log in and create a request', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ali', email: 'ali@test.edu', password: 'secret123' });
    expect(reg.status).toBe(201);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ali@test.edu', password: 'secret123' });
    expect(login.status).toBe(200);
    expect(login.body.token).toBeDefined();

    const created = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${login.body.token}`)
      .send({ category: 'IT Support', description: 'Wi-Fi is down in Block C' });
    expect(created.status).toBe(201);
    expect(created.body.request.status).toBe('Submitted');
  });

  test('requests need a token', async () => {
    const res = await request(app).get('/api/requests');
    expect(res.status).toBe(401);
  });
});

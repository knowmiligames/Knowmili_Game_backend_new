import { validateEnv } from './env.schema';

describe('validateEnv', () => {
  it('does not require or include a PostgreSQL connection setting', () => {
    const config = validateEnv({});

    expect(config).not.toHaveProperty('DATABASE_URL');
  });
});

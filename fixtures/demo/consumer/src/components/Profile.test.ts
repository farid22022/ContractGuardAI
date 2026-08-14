import { describe, expect, it } from 'vitest';

describe('Profile contract expectation', () => {
  it('documents the v1 email field expected by the consumer', () => {
    const user = { id: 101, name: 'John', email: 'john@example.com' };

    expect(user.email).toBe('john@example.com');
  });
});

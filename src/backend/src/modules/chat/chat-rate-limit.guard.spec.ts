import { HttpException, HttpStatus } from '@nestjs/common';
import { ChatRateLimitGuard } from './chat-rate-limit.guard';

const contextFor = (request: any) => ({
  switchToHttp: () => ({ getRequest: () => request }),
}) as any;

describe('ChatRateLimitGuard', () => {
  it('allows up to ten messages in a minute and rejects the next one', () => {
    const guard = new ChatRateLimitGuard();
    const context = contextFor({ ip: '127.0.0.1', user: { user_id: 10 } });

    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect(guard.canActivate(context)).toBe(true);
    }
    try {
      guard.canActivate(context);
      throw new Error('Expected rate limit to reject request');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
  });

  it('keeps separate rate limits for separate users', () => {
    const guard = new ChatRateLimitGuard();
    const firstUser = contextFor({ ip: '127.0.0.1', user: { user_id: 10 } });
    const secondUser = contextFor({ ip: '127.0.0.1', user: { user_id: 11 } });

    for (let attempt = 0; attempt < 10; attempt += 1) guard.canActivate(firstUser);
    expect(guard.canActivate(secondUser)).toBe(true);
  });
});

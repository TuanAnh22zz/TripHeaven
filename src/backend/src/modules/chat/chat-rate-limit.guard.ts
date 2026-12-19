import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';

@Injectable()
export class ChatRateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();
  private readonly windowMs = 60_000;
  private readonly maxRequests = 10;
  private lastCleanupAt = 0;

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const key = request.user?.user_id
      ? `user:${request.user.user_id}`
      : `ip:${request.ip || request.socket?.remoteAddress || 'unknown'}`;
    const now = Date.now();
    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + this.windowMs };
      this.buckets.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > this.maxRequests) {
      throw new HttpException('Bạn gửi tin nhắn quá nhanh. Vui lòng chờ một phút rồi thử lại.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (now - this.lastCleanupAt > this.windowMs) {
      this.lastCleanupAt = now;
      for (const [bucketKey, value] of this.buckets) {
        if (value.resetAt <= now) this.buckets.delete(bucketKey);
      }
    }
    return true;
  }
}

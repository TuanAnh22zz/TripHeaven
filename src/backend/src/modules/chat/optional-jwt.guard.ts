import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class OptionalJwtGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) return true;

    try {
      const payload = await this.jwtService.verifyAsync(authorization.slice(7));
      request.user = {
        user_id: payload.user_id,
        username: payload.username,
        role: payload.role,
      };
    } catch {
      // An absent/expired optional session is treated as a guest session.
      request.user = undefined;
    }
    return true;
  }
}

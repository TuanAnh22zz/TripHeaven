import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { UserRoles } from 'src/models/UserModel/user.model';

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();

    if (request.user?.role !== UserRoles.Admin) {
      throw new ForbiddenException('Chỉ tài khoản Admin mới được phép thực hiện thao tác này.');
    }

    return true;
  }
}

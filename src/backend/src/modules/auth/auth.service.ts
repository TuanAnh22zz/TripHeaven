// src/modules/auth/auth.service.ts

import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { OAuth2Client } from 'google-auth-library';
import { UserService } from '../user/user.service';

// ... validateUser giữ nguyên ...

@Injectable()
export class AuthService {
    private readonly googleClientId: string;
    private readonly googleClient: OAuth2Client;

    constructor(
        private readonly userService: UserService,
        private readonly jwtService: JwtService,
        configService: ConfigService,
      ) {
        this.googleClientId = configService.getOrThrow<string>('GOOGLE_CLIENT_ID');
        this.googleClient = new OAuth2Client(this.googleClientId);
      }
    
      async validateUser(indentifier: string, password: string){
        const user = await this.userService.findByEmailOrUsername(indentifier)
      
        if(!user){
          throw new BadRequestException('Tài khoản chưa được đăng kí.')
        }
    
        const isCorrectPassword = user.comparePassword(password)
        if(!isCorrectPassword){
          throw new BadRequestException("Mật khẩu không chính xác.")
        }
    
        const userData = user.get({ plain: true });
        
       
        return {
          user_id: userData.user_id,
          username: userData.username, 
          role: userData.role,
          first_name: userData.first_name,
          last_name: userData.last_name,
          email: userData.email,
          address: userData.address,
          avatar_url: userData.avatar_url,
          phone: userData.phone


          
        };  
      }

      async googleLogin(credential: string) {
        const ticket = await this.googleClient
          .verifyIdToken({
            idToken: credential,
            audience: this.googleClientId,
          })
          .catch(() => {
            throw new UnauthorizedException('Google credential không hợp lệ hoặc đã hết hạn.');
          });

        const payload = ticket.getPayload();
        if (!payload?.sub || !payload.email || payload.email_verified !== true) {
          throw new UnauthorizedException('Tài khoản Google chưa xác minh email.');
        }

        let user = await this.userService.findByGoogleId(payload.sub);

        if (!user) {
          const email = payload.email.toLowerCase();
          const existingUser = await this.userService.findByEmail(email);

          if (existingUser) {
            throw new ConflictException(
              'Email đã có tài khoản. Hãy đăng nhập bằng mật khẩu trước.',
            );
          }

          user = await this.userService.createGoogleUser({
            googleId: payload.sub,
            email,
            firstName: payload.given_name,
            lastName: payload.family_name,
            avatarUrl: payload.picture,
          });
        }

        return this.login(user.getUserWithoutPassword());
      }
  
      async login(user: any)
      {
       
        const payload = { 
            user_id: user.user_id, 
            username: user.username, 
            role: user.role,
            first_name: user.first_name ,
            last_name: user.last_name,
            email: user.email,
            address: user.address,
            avatar_url: user.avatar_url,
            phone: user.phone


          };
        
        const accessToken = await this.jwtService.signAsync(payload);
        
        return {message:"Đăng nhập thành công.", accessToken: accessToken,user: user,}
      }
}

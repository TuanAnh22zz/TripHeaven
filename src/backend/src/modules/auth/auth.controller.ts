import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/create-login.dto';
import { LocalAuthGuard } from './guards/local-auth.guard';
import { GoogleLoginDto } from './dto/google-login.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @UseGuards(LocalAuthGuard)
  @Post('login')
  async login(@Req() req: any) {
      console.log(req.user)
      return this.authService.login(req.user);  
    }

  @Post('google')
    async googleLogin(@Body() dto: GoogleLoginDto) {
      return this.authService.googleLogin(dto.credential);
    }

}

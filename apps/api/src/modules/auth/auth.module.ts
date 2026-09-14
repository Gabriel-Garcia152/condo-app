import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule } from '@nestjs/config';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtVerifierService } from './supabase/jwt-verifier.service';
import {
  supabaseAnonProvider,
  supabaseAdminProvider,
} from './supabase/supabase.providers';
import {
  SUPABASE_ANON_CLIENT,
  SUPABASE_ADMIN_CLIENT,
} from './supabase/supabase.constants';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule, PassportModule, ConfigModule],
  controllers: [AuthController],
  providers: [
    supabaseAnonProvider,
    supabaseAdminProvider,
    JwtVerifierService,
    AuthService,
    JwtStrategy,
  ],
  exports: [
    AuthService,
    JwtVerifierService,
    SUPABASE_ANON_CLIENT,
    SUPABASE_ADMIN_CLIENT,
  ],
})
export class AuthModule {}

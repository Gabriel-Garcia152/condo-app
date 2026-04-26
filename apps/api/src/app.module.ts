import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { UsersModule } from './modules/users/users.module';
import { CondominiumModule } from './modules/condominium/condominium.module';
import { RequestModule } from './modules/request/request.module';

@Module({
  imports: [UsersModule, CondominiumModule, RequestModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

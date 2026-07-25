import { Global, Module } from '@nestjs/common';
import { StorageServiceFacade } from './storage.service';

@Global()
@Module({
  providers: [StorageServiceFacade],
  exports: [StorageServiceFacade],
})
export class StorageModule {}

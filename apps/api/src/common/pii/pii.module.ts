import { Global, Module } from "@nestjs/common";
import { PiiCipherService } from "./pii-cipher.service";

// CORE-21: one cipher for every module that stores personal data (profiles, contracts, salary).
@Global()
@Module({
  providers: [PiiCipherService],
  exports: [PiiCipherService]
})
export class PiiModule {}

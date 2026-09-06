import { Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';
import configuration from './configuration';
import { validationSchema } from './validation.schema';

@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validationSchema,
      // allowUnknown: Vercel (and other hosts) inject platform vars
      // (VERCEL, VERCEL_URL, VERCEL_GIT_COMMIT_SHA, …) that are not in
      // validation.schema.ts. Joi's default allowUnknown:false would reject
      // them and crash boot the moment Nest actually starts on Vercel.
      validationOptions: { abortEarly: false, allowUnknown: true },
    }),
  ],
})
export class ConfigModule {}

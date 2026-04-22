import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ConfigService } from "@nestjs/config";
import { AppModule } from "./app.module";
import { SuccessResponseInterceptor } from "./common/interceptors/success-response.interceptor";
import { PrismaService } from "./prisma/prisma.service";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);
  const prismaService = app.get(PrismaService);
  const apiPrefix = configService.get<string>("API_PREFIX") ?? "api";
  const frontendUrl = configService.get<string>("FRONTEND_URL") ?? "http://localhost:3000";
  const port = Number(configService.get<string>("PORT") ?? 3001);

  app.setGlobalPrefix(apiPrefix);
  app.enableCors({
    origin: frontendUrl,
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidUnknownValues: false,
    }),
  );
  app.useGlobalInterceptors(new SuccessResponseInterceptor());
  await prismaService.enableShutdownHooks(app);

  await app.listen(port);
}
bootstrap();

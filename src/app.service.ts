import { Injectable } from "@nestjs/common";

@Injectable()
export class AppService {
  getHealth() {
    return {
      service: "be-timeline",
      status: "ok",
      timestamp: new Date().toISOString(),
    };
  }
}

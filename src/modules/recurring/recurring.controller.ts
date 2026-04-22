import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards, Request } from "@nestjs/common";
import { RecurringService } from "./recurring.service";
import { CreateRecurringRuleDto, UpdateRecurringRuleDto } from "./dto/recurring-rule.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { JwtPayload } from "../auth/interfaces/jwt-payload.interface";

@Controller("recurring")
@UseGuards(JwtAuthGuard)
export class RecurringController {
  constructor(private readonly recurringService: RecurringService) {}

  @Post("rules")
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateRecurringRuleDto) {
    return this.recurringService.createRule(user.sub, dto);
  }

  @Get("rules")
  findAll(@CurrentUser() user: JwtPayload) {
    return this.recurringService.getRules(user.sub);
  }

  @Patch("rules/:id")
  update(@CurrentUser() user: JwtPayload, @Param("id") id: string, @Body() dto: UpdateRecurringRuleDto) {
    return this.recurringService.updateRule(user.sub, id, dto);
  }

  @Delete("rules/:id")
  remove(@CurrentUser() user: JwtPayload, @Param("id") id: string) {
    return this.recurringService.deleteRule(user.sub, id);
  }

  @Post("exceptions")
  createException(@CurrentUser() user: JwtPayload, @Body() dto: { ruleId: string; date: string; type: "SKIP" | "OVERRIDE" }) {
    return this.recurringService.createException(user.sub, dto.ruleId, dto.date, dto.type);
  }
}

import { BadRequestException, Body, Controller, Post, Req } from "@nestjs/common";
import { z } from "zod";
import { orgIdOf, type AuthedRequest } from "./auth.guard";
import { askCopilot } from "./copilot.service";

const QuerySchema = z.object({ question: z.string().min(3).max(2000) });

@Controller("copilot")
export class CopilotController {
  @Post("query")
  async query(@Req() req: AuthedRequest, @Body() body: unknown) {
    const parsed = QuerySchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const orgId = await orgIdOf(req);
    return askCopilot(orgId, parsed.data.question);
  }
}

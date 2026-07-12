import { getLatestLeaks } from "./db";
import { handleScheduled, type Env } from "./scheduled";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/leaks") {
      const leaks = await getLatestLeaks(env.DB);
      return Response.json({ leaks });
    }

    if (url.pathname === "/api/health") {
      return Response.json({ ok: true });
    }

    return new Response("Not found", { status: 404 });
  },

  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(handleScheduled(env));
  },
} satisfies ExportedHandler<Env>;

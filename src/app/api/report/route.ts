import { enforceLimit, errorResponse, readJson } from "@/lib/http";
import { recordMetric } from "@/lib/metrics";
import { ReportRequest } from "@/lib/schemas";

/** "Report a problem" on a lesson: logged to metrics (no AI call). */
export async function POST(request: Request): Promise<Response> {
  const limited = await enforceLimit("report", request);
  if (limited) return limited;

  const json = await readJson(request);
  if (!json.ok) return json.response;

  const parsed = ReportRequest.safeParse(json.body);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid report.";
    return errorResponse(message, 400, "invalid_input");
  }

  recordMetric({ type: "report", ...parsed.data });
  return Response.json({ ok: true });
}

import { enforceLimit, errorResponse, readJson } from "@/lib/http";
import { ShareRequest } from "@/lib/schemas";
import { saveSharedCourse, shareEnabled } from "@/lib/share";

/** A whole course can be larger than the normal request limit. */
const MAX_SHARE_CHARS = 120_000;

export async function POST(request: Request): Promise<Response> {
  if (!shareEnabled()) {
    return errorResponse(
      "Sharing isn't available on this server.",
      404,
      "server_config",
    );
  }

  const limited = await enforceLimit("share", request);
  if (limited) return limited;

  const json = await readJson(request, MAX_SHARE_CHARS);
  if (!json.ok) return json.response;

  const parsed = ShareRequest.safeParse(json.body);
  if (!parsed.success) {
    return errorResponse("That course can't be shared.", 400, "invalid_input");
  }
  const { course, confirmNotes } = parsed.data;
  if (course.usedNotes && !confirmNotes) {
    return errorResponse(
      "Please confirm you're okay sharing a course built from your notes.",
      400,
      "invalid_input",
    );
  }

  try {
    const id = await saveSharedCourse(course);
    return Response.json({ id, path: `/course/${id}` });
  } catch (error) {
    console.error("[share] save failed:", error);
    return errorResponse(
      "Couldn't create a share link. Please try again.",
      502,
      "server_config",
    );
  }
}

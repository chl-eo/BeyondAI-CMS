import type { StaffAuth } from "./config";

export async function handleStaffAuth(auth: StaffAuth, request: Request, origin: string) {
  const path = new URL(request.url).pathname;
  const allowed = request.method === "GET"
    ? path === "/api/auth/get-session"
    : request.method === "POST" &&
      ["/api/auth/sign-in/email", "/api/auth/sign-out"].includes(path);

  if (!allowed || (request.method === "POST" && request.headers.get("origin") !== origin)) {
    return Response.json({ message: "Request denied." }, { status: 403 });
  }
  const response = await auth.handler(request);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

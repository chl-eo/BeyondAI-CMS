export function readAuthEnvironment(environment: NodeJS.ProcessEnv) {
  const secret = environment.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32 || secret.includes("CHANGE_ME")) {
    throw new Error("Run npm.cmd run staff:setup to configure the local authentication secret.");
  }

  const baseURL = environment.BETTER_AUTH_URL || "http://127.0.0.1:3000";
  const url = new URL(baseURL);
  if (
    url.protocol !== "http:" || url.hostname !== "127.0.0.1" ||
    url.username || url.password || url.pathname !== "/" || url.search || url.hash
  ) {
    throw new Error("Use a loopback authentication URL such as http://127.0.0.1:3000.");
  }
  return { secret, baseURL: url.origin };
}

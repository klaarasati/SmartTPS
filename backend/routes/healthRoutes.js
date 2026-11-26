import { getHealth } from "../controllers/healthController.js";

export async function handleHealth(request) {
  const data = getHealth();

  return Response.json(data);
}

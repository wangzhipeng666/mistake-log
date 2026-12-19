import { getChatGPTUser } from "../../chatgpt-auth";
import { bucket, getQuestion } from "../../storage";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const user = await getChatGPTUser();
  if (!user) return new Response(null,{status:401});
  const params = new URL(req.url).searchParams;
  const key = params.get("key")||"";
  const question = await getQuestion(user.userId, params.get("id")||"");
  if (!question?.photos.includes(key)) return new Response(null,{status:404});
  const object = await bucket().get(key+(params.has("thumb")?".thumb":""));
  if (!object) return new Response(null,{status:404});
  return new Response(object.body as unknown as ReadableStream, {headers:{
    "Content-Type":"image/jpeg","X-Content-Type-Options":"nosniff",
    "Cache-Control":"private, no-cache","ETag":object.httpEtag,
  }});
}

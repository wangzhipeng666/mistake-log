import { requireChatGPTUser } from "./chatgpt-auth";
import { loadNotebook } from "./storage";
import Notebook from "./notebook";
export const dynamic = "force-dynamic";
export default async function Page() {
  const user = await requireChatGPTUser("/");
  const {items, showDemo} = await loadNotebook(user.userId);
  return <Notebook initial={items} demo={showDemo} user={user.displayName} />;
}

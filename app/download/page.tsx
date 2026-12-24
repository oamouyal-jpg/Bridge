import { redirect } from "next/navigation";

/** There is no separate app; old links go to the home page. */
export default function DownloadPage() {
  redirect("/");
}

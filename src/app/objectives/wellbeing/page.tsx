import { redirect } from "next/navigation";

// Well-being now lives on the Ratings page with any other 1–10 scales.
export default function WellbeingPage() {
  redirect("/objectives/ratings");
}

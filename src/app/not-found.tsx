import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function NotFound() {
  return (
    <main className="lost">
      <Logo />
      <h1>Somebody peeled this page off</h1>
      <Link className="button" href="/">
        Back to the cans
      </Link>
    </main>
  );
}

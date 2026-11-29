import { Suspense } from "react";
import { VerifyForm } from "./VerifyForm";

export const metadata = { title: "Verify · EasySite" };

export default function VerifyPage() {
  return (
    <Suspense fallback={null}>
      <VerifyForm />
    </Suspense>
  );
}

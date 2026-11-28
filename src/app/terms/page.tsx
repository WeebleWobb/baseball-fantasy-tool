import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { APP_NAME } from "@/lib/constants";
import { renderLegalDoc } from "@/lib/legal-docs";

export const metadata: Metadata = {
  title: `Terms of Service | ${APP_NAME}`,
};

export default function TermsOfServicePage() {
  return <LegalPage html={renderLegalDoc("terms-of-service")} />;
}

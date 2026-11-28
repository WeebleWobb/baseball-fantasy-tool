import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { APP_NAME } from "@/lib/constants";
import { renderLegalDoc } from "@/lib/legal-docs";

export const metadata: Metadata = {
  title: `Privacy Policy | ${APP_NAME}`,
};

export default function PrivacyPolicyPage() {
  return <LegalPage html={renderLegalDoc("privacy-policy")} />;
}

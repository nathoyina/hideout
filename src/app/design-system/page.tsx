import type { Metadata } from "next";
import { DesignSystem } from "./DesignSystem";

export const metadata: Metadata = { title: "Hideout design system" };

export default function DesignSystemPage() {
  return <DesignSystem />;
}

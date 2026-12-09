import type { Metadata } from "next";
import { ExportForm } from "./export-form";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Export" };

export default function ExportPage() {
  return (
    <>
      <PageHeader title="Export to Excel" description="Download your work record as an .xlsx file — for appraisals, invoices, interviews or backups." />
      <ExportForm />
    </>
  );
}

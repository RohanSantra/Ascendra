import { useState } from "react";
import { toast } from "sonner";
import { Download } from "@/components/ui/icons.jsx";
import { Button } from "@/components/ui/Button.jsx";

export function CertificateDownloadButton({
  certificate,
  className = "w-full sm:w-auto"
}) {
  const [pending, setPending] = useState(false);

  async function handleDownload() {
    setPending(true);
    try {
      const verificationUrl = new URL(
        `${import.meta.env.BASE_URL}verify-certificate/${encodeURIComponent(certificate.verificationRef)}`,
        window.location.origin
      ).toString();
      const qrModule = await import("qrcode");
      const createQrDataUrl = qrModule.toDataURL ?? qrModule.default?.toDataURL;
      if (!createQrDataUrl) {
        throw new Error("QR code generation is currently unavailable.");
      }
      const verificationQrDataUrl = await createQrDataUrl(verificationUrl, {
        errorCorrectionLevel: "H",
        margin: 2,
        width: 320,
        color: { dark: "#102f38", light: "#ffffff" }
      });
      const { createCertificatePdf } = await import("../certificatePdf.js");
      const bytes = await createCertificatePdf(certificate, {
        verificationOrigin: window.location.origin,
        verificationUrl,
        verificationQrDataUrl
      });
      const url = URL.createObjectURL(
        new Blob([bytes], { type: "application/pdf" })
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${certificate.number}.pdf`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Certificate PDF downloaded.");
    } catch (error) {
      toast.error(error.message || "Unable to create the certificate PDF.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      className={`min-h-11 ${className}`}
      loading={pending}
      onClick={handleDownload}
    >
      <Download size={15} aria-hidden="true" />
      Download PDF
    </Button>
  );
}

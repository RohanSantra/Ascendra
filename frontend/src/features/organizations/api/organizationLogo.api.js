import { createDirectUploadTask } from "@/lib/api/directUpload.js";

export async function uploadOrganizationLogo(file, options) {
  return createDirectUploadTask({
    file,
    initiatePath: "/organizations/applications/logo/upload/initiate",
    confirmPath: "/organizations/applications/logo/upload/confirm",
    includeIntentId: true
  }).run(options);
}

"use server";

import { processDeliveryRequest, type SubmitState } from "@/lib/delivery-request";
import { saveDeliveryRequest } from "@/lib/supabase/delivery-requests";
import { formDataToInput } from "@/lib/validation";

// A server action is a public endpoint: anyone can POST to it, so everything is validated inside.
export async function submitDeliveryRequest(_previous: SubmitState, formData: FormData): Promise<SubmitState> {
  return processDeliveryRequest(formDataToInput(formData), saveDeliveryRequest);
}

import { DeliveryForm } from "@/components/DeliveryForm";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-8">
      <h1 className="text-2xl font-semibold">Request hay delivery</h1>
      <p className="mt-2 text-neutral-700">
        Tell us where and how much, and we will show your delivery fee.
      </p>
      <DeliveryForm />
    </main>
  );
}

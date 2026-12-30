import { $isLoadedStore, $userStore } from "@clerk/astro/client";

$userStore.subscribe((user) => {
  const avatar = document.querySelector("[data-member-avatar] > span");
  if (!avatar || !user?.hasImage || avatar.querySelector("img")) return;
  const image = new Image();
  image.alt = "";
  image.referrerPolicy = "no-referrer";
  image.className = "absolute inset-0 size-full bg-secondary object-cover";
  image.addEventListener("error", () => image.remove());
  image.src = user.imageUrl;
  avatar.append(image);
});

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest<HTMLButtonElement>(
    "button[data-sign-out]",
  );
  if (!button) return;
  button.disabled = true;
  // Clerk loads after the page, so an early click waits for it.
  const stop = $isLoadedStore.subscribe(async (isLoaded) => {
    if (!isLoaded) return;
    queueMicrotask(() => stop());
    try {
      await window.Clerk?.signOut({ redirectUrl: "/login" });
    } finally {
      button.disabled = false;
    }
  });
});

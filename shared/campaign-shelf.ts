export async function openCampaignBook(book: HTMLElement): Promise<void> {
  book.dataset.opening = "true";
  const cover = book.querySelector(".campaign-volume-cover");
  const animations = cover?.getAnimations?.() ?? [];
  await Promise.allSettled(animations.map((animation) => animation.finished));
}

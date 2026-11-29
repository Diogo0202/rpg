"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { openCampaignBook } from "../../shared/campaign-shelf";
import "../../shared/campaign-shelf.css";

type Campaign = {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
};

export function CampaignShelf({ campaigns, viewerId }: { campaigns: Campaign[]; viewerId: string }) {
  const router = useRouter();

  return (
    <ul className="campaign-shelf" aria-label="Estante de campanhas">
      {campaigns.map((campaign) => {
        const href = "/app/campaign/" + campaign.id;
        return (
          <li className="campaign-shelf-slot" key={campaign.id}>
            <Link
              className="campaign-volume"
              href={href}
              onNavigate={(event) => {
                if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
                const book = document.getElementById("campaign-volume-" + campaign.id);
                if (!book) return;
                event.preventDefault();
                if (book.closest(".campaign-shelf")?.querySelector("[data-opening]")) return;
                void openCampaignBook(book).then(() => {
                  if (book.isConnected) router.push(href);
                });
              }}
              id={"campaign-volume-" + campaign.id}
            >
              <span className="campaign-volume-pages" aria-hidden="true" />
              <span className="campaign-volume-cover">
                <span className="campaign-volume-role">{campaign.owner_id === viewerId ? "Mestre" : "Membro"}</span>
                <span className="campaign-volume-name">{campaign.name}</span>
                {campaign.description && <span className="campaign-volume-description">{campaign.description}</span>}
                <span className="campaign-volume-action">Abrir campanha <span aria-hidden="true">↗</span></span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

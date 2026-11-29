import { createRoot } from "react-dom/client";
import { createHashHistory, RouterProvider } from "@tanstack/react-router";
import { getRouter } from "./router";
import "./styles.css";

const container = document.getElementById("app");
if (!container) throw new Error("A tela inicial do RPG-Atlas não está disponível.");

const router = getRouter(createHashHistory());
createRoot(container).render(<RouterProvider router={router} />);

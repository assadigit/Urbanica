import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import Home from "../features/Home";
import SuburbPage from "../features/SuburbPage";
import MapView from "../map/MapView";
const root = document.getElementById("root");
if (root) createRoot(root).render(
  <BrowserRouter><Routes>
    <Route path="/" element={<><MapView /><Home /></>} />
    <Route path="/suburbs/:suburbId" element={<SuburbPage />} />
  </Routes></BrowserRouter>,
);

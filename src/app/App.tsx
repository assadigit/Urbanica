import { BrowserRouter, Route, Routes } from "react-router";
import Home from "../features/Home";
import SuburbPage from "../features/SuburbPage";
import MapView from "../map/MapView";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Home first so the skip link, logo and search lead the tab
            order; both parts are fixed/absolute so nothing visual
            changes (Agent D's accessibility REQUEST, see
            docs/progress/D.md) */}
        <Route path="/" element={<><Home /><MapView /></>} />
        <Route path="/suburbs/:suburbId" element={<SuburbPage />} />
      </Routes>
    </BrowserRouter>
  );
}

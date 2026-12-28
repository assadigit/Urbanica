import { BrowserRouter, Route, Routes } from "react-router";
import Home from "../features/Home";
import SuburbPage from "../features/SuburbPage";
import MapView from "../map/MapView";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<><MapView /><Home /></>} />
        <Route path="/suburbs/:suburbId" element={<SuburbPage />} />
      </Routes>
    </BrowserRouter>
  );
}

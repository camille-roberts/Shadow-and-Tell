import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import Projector from "./Projector.jsx";
import "./index.css";

const isProjector = window.location.hash === "#projector";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>{isProjector ? <Projector /> : <App />}</React.StrictMode>
);

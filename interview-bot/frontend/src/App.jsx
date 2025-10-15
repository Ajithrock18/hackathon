import React from 'react';
import { Switch, Route } from "wouter";
import LandingPage from "./components/LandingPage";
import Navbar from "./components/Navbar";
import AgentPage from "./pages/Agent";

function Router() {
  return (
    <div>
      <Navbar />
      <Switch>
        <Route path="/" component={LandingPage} />
        <Route path="/agent" component={AgentPage} />
        <Route path="/demo" component={AgentPage} />
      </Switch>
    </div>
  );
}

function App() {
  return <Router />;
}

export default App;

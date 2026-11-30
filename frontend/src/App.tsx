import { Headphones, PhoneCall, RadioTower, Users } from 'lucide-react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
import { OverviewPage } from './pages/OverviewPage';
import { PlaceholderPage } from './pages/PlaceholderPage';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<OverviewPage />} />
          <Route
            path="agents"
            element={
              <PlaceholderPage
                title="Agents"
                description="Manage agent availability, campaigns, and products."
                icon={Users}
              />
            }
          />
          <Route
            path="calls"
            element={
              <PlaceholderPage
                title="Calls"
                description="Monitor incoming calls and assignment outcomes."
                icon={PhoneCall}
              />
            }
          />
          <Route
            path="simulator"
            element={
              <PlaceholderPage
                title="Call Simulator"
                description="Test call distribution workflows in a controlled environment."
                icon={RadioTower}
              />
            }
          />
          <Route
            path="workspace"
            element={
              <PlaceholderPage
                title="Agent Workspace"
                description="Handle call notifications and agent responses."
                icon={Headphones}
              />
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;


import ContinuationReport from "@/components/App/ContinuationReports/ContinuationReport";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { mount } from "cypress/react";
import { AuthProvider } from "react-oidc-context";
import { OidcConfig } from "@/utils/config";
import { login } from "../../../../support/login";

describe("ContinuationReport.cy.tsx", () => {
  const queryClient = new QueryClient();

  const defaultProps = {
    caseFileId: 123,
    contextType: "INSPECTION",
    contextId: 456,
    allowCreateEntry: true,
    isInspection: false,
  };

  const mountWithRouter = (props: typeof defaultProps) => {
    const rootRoute = createRootRoute();
    const indexRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/',
      component: () => (
        <AuthProvider {...OidcConfig}>
          <QueryClientProvider client={queryClient}>
            <ContinuationReport {...props} />
          </QueryClientProvider>
        </AuthProvider>
      )
    });
    const routeTree = rootRoute.addChildren([indexRoute]);
    const memoryHistory = createMemoryHistory({ initialEntries: ['/'] });
    const router = createRouter({ routeTree, history: memoryHistory });

    mount(<RouterProvider router={router as never} />);
  };

  beforeEach(() => {
    mountWithRouter(defaultProps);
  });

  it("renders the component title", () => {
    cy.contains("Continuation Report").should("exist");
  });

  it("shows New Entry button when allowCreateEntry is true", () => {
    cy.contains("New Entry").should("exist");
  });

  it("hides New Entry button when allowCreateEntry is false", () => {
    mountWithRouter({ ...defaultProps, allowCreateEntry: false });
    cy.contains("New Entry").should("not.exist");
  });

  it("shows search field and allows searching", () => {
    cy.get("#searchTextField").should("exist");
    cy.get("#searchTextField").type("test search");
    cy.get("#searchTextField").should("have.value", "test search");
  });

  it("shows clear button when search has text", () => {
    cy.get("#searchTextField").type("test");
    cy.get("[data-testid='CloseRoundedIcon']").should("exist").click();
    cy.get("#searchTextField").should("have.value", "");
  });

  it("goes back to page 1 when the search changes (COMP-977)", () => {
    const entry = (id: number) => ({
      id,
      date_created: "2024-01-01T12:00:00Z",
      rich_text: `<p>Entry ${id}</p>`,
      text: `Entry ${id}`,
      case_file_id: 123,
      context_type: "INSPECTION",
      context_id: 456,
      created_by_user: { name: "John Doe", auth_user_guid: "user123", id: 1, is_active: true },
      system_generated: true,
      keys: [],
      is_active: true,
    });
    cy.intercept("GET", /\/continuation-reports\?/, {
      items: Array.from({ length: 10 }, (_, i) => entry(i + 1)),
      total: 25,
    }).as("list");
    login("officer");
    queryClient.clear();
    mountWithRouter(defaultProps);

    cy.wait("@list");
    cy.get("[aria-label='Go to page 2']").click();
    cy.wait("@list").its("request.query.page_no").should("eq", "2");

    cy.get("#searchTextField").type("Entry");
    cy.wait("@list").its("request.query").should((query) => {
      expect(query.page_no).to.eq("1");
      expect(query.search_text).to.eq("Entry");
    });
  });
});

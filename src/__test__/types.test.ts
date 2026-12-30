import { describe, expect, it } from "bun:test";
import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import type { QueryClient } from "@tanstack/react-query";
import { gql } from "graphql-request";
import { getGraphData, setGraphData } from "../cache";
import { defineGraphql, type GraphqlDefinitionKey } from "../definition";
import type { useGraphMutation } from "../hooks";
import type {
    GraphDocumentData,
    GraphDocumentItem,
    GraphMutationVariables,
    GraphQueryData,
    GraphQueryItem,
} from "../index";

type Equal<A, B> =
    (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
        ? (<T>() => T extends B ? 1 : 2) extends <T>() => T extends A ? 1 : 2
            ? true
            : false
        : false;
type Assert<T extends true> = T;
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };

type ProductNode = {
    id: number;
    title: string;
};

const productListDocument = gql`
    query ProductList {
        catalog {
            products {
                nodes {
                    id
                    title
                }
            }
        }
    }
` as unknown as TypedDocumentNode<
    {
        catalog: {
            products: {
                nodes: ProductNode[];
            };
        };
    },
    Record<string, never>
>;

const productListDefinition = defineGraphql({
    parseKey: "catalog.products.nodes",
    document: productListDocument,
});

const viewerTagsDocument = gql`
    query ViewerTags {
        viewer {
            tags
        }
    }
` as unknown as TypedDocumentNode<
    {
        viewer: {
            tags: string[];
        };
    },
    Record<string, never>
>;

const viewerTagsDefinition = defineGraphql<{ viewer: { tags: string[] } }>()({
    document: viewerTagsDocument,
});

type DashboardRoot = {
    notifications: Array<{
        id: number;
        message: string;
    }>;
    accountSummary: {
        unreadCount: number;
        creditBalance: number;
    };
};

const dashboardDocument = gql`
    query Dashboard {
        notifications {
            id
            message
        }
        accountSummary {
            unreadCount
            creditBalance
        }
    }
` as unknown as TypedDocumentNode<DashboardRoot, Record<string, never>>;

const dashboardDefinition = defineGraphql({
    parseKey: "",
    key: ["dashboard"],
    document: dashboardDocument,
});

const emptyVariablesMutationDefinition = defineGraphql<
    {
        demo: {
            submit: {
                ok: boolean;
            };
        };
    },
    Exact<{ [key: string]: never }>
>()({
    document: gql`
        mutation SubmitDemo {
            demo {
                submit {
                    ok
                }
            }
        }
    `,
});

const requiredVariablesMutationDefinition = defineGraphql<
    {
        demo: {
            submit: {
                ok: boolean;
            };
        };
    },
    { id: string }
>()({
    document: gql`
        mutation SubmitDemoWithVariables($id: String!) {
            demo {
                submit(id: $id) {
                    ok
                }
            }
        }
    `,
});

function assertEmptyMutationCanOmitVariables(
    mutateAsync: ReturnType<typeof useGraphMutation<typeof emptyVariablesMutationDefinition>>["mutateAsync"]
) {
    void mutateAsync();
}

function assertVariableMutationRequiresVariables(
    mutateAsync: ReturnType<typeof useGraphMutation<typeof requiredVariablesMutationDefinition>>["mutateAsync"]
) {
    // @ts-expect-error variables are required for mutations with GraphQL variables.
    void mutateAsync();
    void mutateAsync({ id: "demo-id" });
}

function assertCacheDataTypes(queryClient: QueryClient) {
    const regular = getGraphData(queryClient, productListDefinition);
    const infinite = getGraphData(queryClient, productListDefinition, undefined, { kind: "infinite" });
    regular?.map((node) => node.id);
    infinite?.pages[0].map((node) => node.id);

    // @ts-expect-error Regular query data is not infinite-query data.
    setGraphData(queryClient, productListDefinition, undefined, { pages: [], pageParams: [] });
    // @ts-expect-error Infinite-query data must include pages and pageParams.
    setGraphData(queryClient, productListDefinition, undefined, [], { kind: "infinite" });
}

const typeAssertions = {
    graphQueryData: true as Assert<Equal<GraphQueryData<typeof productListDefinition>, ProductNode[]>>,
    graphQueryItem: true as Assert<Equal<GraphQueryItem<typeof productListDefinition>, ProductNode>>,
    graphDocumentData: true as Assert<
        Equal<GraphDocumentData<typeof productListDocument, "catalog.products.nodes">, ProductNode[]>
    >,
    graphDocumentItem: true as Assert<
        Equal<GraphDocumentItem<typeof productListDocument, "catalog.products.nodes">, ProductNode>
    >,
    inferredScalarArrayParseKey: true as Assert<Equal<typeof viewerTagsDefinition.parseKey, "viewer">>,
    inferredScalarArrayKey: true as Assert<Equal<GraphqlDefinitionKey<typeof viewerTagsDefinition>, readonly string[]>>,
    explicitKey: true as Assert<Equal<GraphqlDefinitionKey<typeof dashboardDefinition>, readonly ["dashboard"]>>,
    inferredScalarArrayData: true as Assert<Equal<GraphQueryData<typeof viewerTagsDefinition>, { tags: string[] }>>,
    rootParseKeyData: true as Assert<Equal<GraphQueryData<typeof dashboardDefinition>, DashboardRoot>>,
    rootDocumentData: true as Assert<Equal<GraphDocumentData<typeof dashboardDocument, "">, DashboardRoot>>,
    emptyMutationVariables: true as Assert<
        Equal<GraphMutationVariables<typeof emptyVariablesMutationDefinition>, void>
    >,
    mutationVariables: true as Assert<
        Equal<GraphMutationVariables<typeof requiredVariablesMutationDefinition>, { id: string }>
    >,
    assertEmptyMutationCanOmitVariables,
    assertVariableMutationRequiresVariables,
    assertCacheDataTypes,
};

describe("类型工具", () => {
    it("暴露可用于 parseKey 解析后的数据与数组元素类型", () => {
        expect(productListDefinition.parseKey).toBe("catalog.products.nodes");
        expect(productListDefinition.key).toEqual(["catalog", "products", "nodes"]);
        expect(viewerTagsDefinition.parseKey).toBe("viewer");
        expect(viewerTagsDefinition.key).toEqual(["viewer"]);
        expect(dashboardDefinition.parseKey).toBe("");
        expect(emptyVariablesMutationDefinition.parseKey).toBe("demo.submit");
        expect(requiredVariablesMutationDefinition.parseKey).toBe("demo.submit");
        expect(typeAssertions).toBeDefined();
    });
});

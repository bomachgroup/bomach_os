import { createElement, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ToastProvider } from '@/shared/feedback/toast-provider'
import { AUTH_SESSION_QUERY_KEY, type AuthenticatedSession } from '@/shared/auth/session'
import { projectsApi, type PaginatedDto, type ProjectDto } from '../projects.api'
import {
  operationsWorkflowsApi,
  type ContractDocument,
  type ApiPage,
  type ContractRecord,
} from '../operations-workflows.api'
import { validateContractWorkflowSearch } from '../operations-workflows.search'
import { ContractsPage } from './operations-workflow-pages'

Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
  configurable: true,
  value(this: HTMLDialogElement) {
    this.setAttribute('open', '')
  },
})
Object.defineProperty(HTMLDialogElement.prototype, 'close', {
  configurable: true,
  value(this: HTMLDialogElement) {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  },
})

function session(): AuthenticatedSession {
  return {
    user: {
      id: 7,
      email: 'staff@example.test',
      username: 'staff',
      first_name: 'Test',
      last_name: 'Admin',
      is_verified: true,
      created_at: '2026-01-01T00:00:00Z',
      role: null,
      permissions: {},
    },
    employee: {
      user_id: 7,
      employee_id: 'EMP-7',
      username: 'staff',
      email: 'staff@example.test',
      first_name: 'Test',
      last_name: 'Admin',
      designation: 'Administrator',
    },
    roles: [],
    permissions: { contracts: ['create', 'view', 'update', 'delete'] },
  }
}

function contract(overrides: Partial<ContractRecord> = {}): ContractRecord {
  return {
    id: 24,
    project_id: 99,
    name: 'Operations service contract',
    contract_number: 'OPS-CONTRACT-024',
    contract_type: 'fixed_price',
    status: 'pending',
    value: '1200000.00',
    start_date: '2026-10-20',
    end_date: '2027-01-24',
    renewal_parent_id: null,
    signed_by_id: null,
    signed_at: null,
    terminated_at: null,
    termination_reason: '',
    created_at: '2026-10-20T10:00:00Z',
    updated_at: '2026-10-20T10:00:00Z',
    ...overrides,
  }
}

function contractPage(items = [contract()]): ApiPage<ContractRecord> {
  return { items, count: items.length, limit: 10, offset: 0 }
}

function projectPage(): PaginatedDto<ProjectDto> {
  return {
    items: [
      {
        id: 99,
        name: 'Operations project',
        short_code: 'OPS-099',
        category: 'Construction',
        department_id: null,
        client_id: 1,
        branch_id: 4,
        branch_name: 'Enugu',
        employee_ids: [],
        location: 'Enugu',
        priority: 'medium',
        summary: null,
        status: 'in_progress',
        budget: '10000000',
        progress: 45,
        start_date: '2026-01-01',
        deadline: '2027-01-01',
        is_archived: false,
        archived_at: null,
        archived_by_id: null,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        file_url: null,
        expense_count: 0,
        committed_expense_total: '0',
        spent_expense_total: '0',
        consumed_expense_total: '0',
        remaining_budget: '10000000',
      },
    ],
    count: 1,
    limit: 100,
    offset: 0,
  }
}

function contractDocument(overrides: Partial<ContractDocument> = {}): ContractDocument {
  return {
    id: 1,
    original_filename: 'executed-contract.pdf',
    content_type: 'application/pdf',
    size: 2048,
    document_type: 'executed',
    uploaded_by_name: 'Test Admin',
    created_at: '2026-10-20T10:00:00Z',
    download_url: '/contracts/24/documents/1/download',
    ...overrides,
  }
}

function renderContracts(items = [contract()], documents: ContractDocument[] = []) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  })
  queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, session())
  vi.spyOn(operationsWorkflowsApi, 'contracts').mockResolvedValue(contractPage(items))
  vi.spyOn(operationsWorkflowsApi, 'contractDocuments').mockImplementation(async () => [
    ...documents,
  ])
  vi.spyOn(operationsWorkflowsApi, 'contractEvents').mockResolvedValue([])
  vi.spyOn(projectsApi, 'list').mockResolvedValue(projectPage())

  const rootRoute = createRootRoute({ component: Outlet })
  const protectedRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_protected',
    component: Outlet,
  })
  const contractsRoute = createRoute({
    getParentRoute: () => protectedRoute,
    path: '/works/contracts',
    validateSearch: validateContractWorkflowSearch,
    component: ContractsPage,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([protectedRoute.addChildren([contractsRoute])]),
    history: createMemoryHistory({
      initialEntries: ['/works/contracts?search=&status=&contractType=&page=1'],
    }),
  })

  const result = render(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(ToastProvider, null, createElement(RouterProvider, { router })),
    ) as ReactNode,
  )
  return { ...result, queryClient }
}

describe('ContractsPage', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('renders contract records as responsive cards with grouped commercial details', async () => {
    const item = contract({
      name: 'Operations long-term facilities service agreement',
      contract_number: 'OPS-ENUGU-REGIONAL-SERVICE-CONTRACT-2026-024',
    })
    renderContracts([item])

    const card = await screen.findByRole('article', {
      name: 'Operations long-term facilities service agreement contract',
    })
    expect(within(card).getByText(new RegExp(item.contract_number))).toBeInTheDocument()
    expect(within(card).getByText('Contract value')).toBeInTheDocument()
    expect(within(card).getByText('₦1,200,000')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Details' })).toBeInTheDocument()
  })

  it('does not offer deletion for completed contracts', async () => {
    const user = userEvent.setup()
    renderContracts([contract({ status: 'completed', signed_at: '2026-10-22T10:00:00Z' })])

    await user.click(await screen.findByRole('button', { name: 'Details' }))
    expect(screen.getByRole('dialog', { name: 'Operations service contract' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it('requires confirmation before deleting an eligible pending contract', async () => {
    const user = userEvent.setup()
    const deleteContract = vi
      .spyOn(operationsWorkflowsApi, 'deleteContract')
      .mockResolvedValue({ detail: 'deleted' })
    renderContracts()

    await user.click(await screen.findByRole('button', { name: 'Details' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    const confirmation = screen.getByRole('dialog', { name: 'Delete contract?' })
    expect(within(confirmation).getByText('OPS-CONTRACT-024 · Contract #24')).toBeInTheDocument()
    expect(deleteContract).not.toHaveBeenCalled()
    await user.click(within(confirmation).getByRole('button', { name: 'Cancel' }))
    expect(deleteContract).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Delete contract' }))
    await waitFor(() => expect(deleteContract).toHaveBeenCalledWith(24))
  })

  it('requires an executed contract upload before signing and labels supporting files distinctly', async () => {
    const user = userEvent.setup()
    const documents = [
      contractDocument({
        id: 2,
        original_filename: 'scope-notes.pdf',
        document_type: 'supporting',
      }),
    ]
    const uploadDocument = vi
      .spyOn(operationsWorkflowsApi, 'uploadContractDocument')
      .mockImplementation(async (_id, file, documentType) => {
        const uploaded = contractDocument({
          id: 3,
          original_filename: file.name,
          document_type: documentType as ContractDocument['document_type'],
          size: file.size,
        })
        documents.push(uploaded)
        return uploaded
      })
    const signContract = vi
      .spyOn(operationsWorkflowsApi, 'signContract')
      .mockResolvedValue(
        contract({ status: 'active', signed_by_id: 7, signed_at: '2026-10-22T10:00:00Z' }),
      )
    renderContracts([contract()], documents)

    await user.click(await screen.findByRole('button', { name: 'Details' }))
    expect(screen.getByText('Supporting document · 2 KB · Test Admin')).toBeInTheDocument()
    expect(screen.getByText(/Supporting documents do not count/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record signing' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()

    await user.upload(
      screen.getByLabelText('Upload executed contract'),
      new File(['signed contract'], 'signed-contract.pdf', { type: 'application/pdf' }),
    )
    await waitFor(() =>
      expect(uploadDocument).toHaveBeenCalledWith(24, expect.any(File), 'executed'),
    )
    expect(await screen.findByRole('button', { name: 'Record signing' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Record signing' }))
    const signingDialog = screen.getByRole('dialog', { name: 'Record contract signing' })
    await user.type(within(signingDialog).getByLabelText(/^Signatory name/), 'Test Admin')
    await user.click(within(signingDialog).getByRole('button', { name: 'Record signature' }))
    await waitFor(() =>
      expect(signContract).toHaveBeenCalledWith(24, {
        signatory_name: 'Test Admin',
        signing_date: expect.any(String),
      }),
    )
  })

  it('keeps signing unavailable and displays the upload error if the executed file is rejected', async () => {
    const user = userEvent.setup()
    vi.spyOn(operationsWorkflowsApi, 'uploadContractDocument').mockRejectedValue(
      new Error('The file exceeds the permitted upload size.'),
    )
    renderContracts()

    await user.click(await screen.findByRole('button', { name: 'Details' }))
    await user.upload(
      screen.getByLabelText('Upload executed contract'),
      new File(['signed contract'], 'signed-contract.pdf', { type: 'application/pdf' }),
    )

    expect(
      await screen.findByText('The file exceeds the permitted upload size.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record signing' })).not.toBeInTheDocument()
  })

  it('uses the shared popup shell for contract creation and presents validation errors inline', async () => {
    const user = userEvent.setup()
    renderContracts([])

    await user.click(await screen.findByRole('button', { name: 'Create contract' }))
    const dialog = screen.getByRole('dialog', { name: 'Create contract' })
    expect(within(dialog).getByRole('heading', { name: 'Create contract' })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Create contract' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Select the owning project.')
  })
})

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '../test-utils';
import ImportDocumentsModal from '../../src/components/ImportDocumentsModal';
import userEvent from '@testing-library/user-event';

vi.mock('../../src/store/documentStore', () => ({
  useDocumentStore: (selector?: (s: unknown) => unknown) => {
    const store = { fetchDocuments: vi.fn() };
    return selector ? selector(store) : store;
  },
}));

describe('ImportDocumentsModal', () => {
  it('renders modal with upload area when open', () => {
    render(<ImportDocumentsModal open={true} onClose={vi.fn()} />);
    expect(screen.getByText('导入文档')).toBeInTheDocument();
    expect(screen.getByText(/点击或拖拽文件/i)).toBeInTheDocument();
  });

  it('does not render when closed', () => {
    render(<ImportDocumentsModal open={false} onClose={vi.fn()} />);
    expect(screen.queryByText('导入文档')).not.toBeInTheDocument();
  });

  it('calls onClose when cancel button clicked', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ImportDocumentsModal open={true} onClose={onClose} />);
    await user.click(screen.getByText('取消'));
    expect(onClose).toHaveBeenCalled();
  });
});

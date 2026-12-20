import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import FileExplorer from './FileExplorer';
import { desktopService } from '../services/desktopService';

jest.mock('../services/desktopService', () => ({
  desktopService: {
    listFiles: jest.fn()
  }
}));

describe('FileExplorer', () => {
  beforeEach(() => {
    desktopService.listFiles.mockImplementation((parent) => Promise.resolve(
      parent === 1
        ? [
          { id: 2, name: 'notes.txt', kind: 'file' },
          { id: 3, name: 'Archive', kind: 'folder' }
        ]
        : [{ id: 4, name: 'inside.txt', kind: 'file' }]
    ));
  });

  afterEach(() => jest.clearAllMocks());

  test('loads and displays the selected folder contents and navigates into subfolders', async () => {
    render(
      <FileExplorer
        folder={{ id: 1, name: 'Documents' }}
        onOpenFile={jest.fn()}
      />
    );

    expect(await screen.findByRole('button', { name: 'notes.txt' })).toBeInTheDocument();
    expect(desktopService.listFiles).toHaveBeenCalledWith(1);

    fireEvent.doubleClick(screen.getByRole('button', { name: 'Archive' }));
    expect(await screen.findByRole('button', { name: 'inside.txt' })).toBeInTheDocument();
    await waitFor(() => expect(desktopService.listFiles).toHaveBeenLastCalledWith(3));
  });

  test('keeps a new folder empty unless an app is explicitly stored there', async () => {
    desktopService.listFiles.mockResolvedValue([]);
    render(
      <FileExplorer
        folder={{ id: 9, name: 'New folder' }}
        apps={[{ kind: 'app', key: 'messages', title: 'Messages', icon: () => null }]}
        appFolders={{}}
      />
    );

    expect(await screen.findByText('此文件夹为空。')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Messages' })).not.toBeInTheDocument();
  });

  test('cuts and pastes a file into the current folder and refreshes the listing', async () => {
    const onMoveItem = jest.fn().mockResolvedValue(undefined);
    render(
      <FileExplorer
        folder={{ id: 1, name: 'Documents' }}
        onMoveItem={onMoveItem}
      />
    );

    const file = await screen.findByRole('button', { name: 'notes.txt' });
    fireEvent.contextMenu(file.closest('.file-explorer-row'));
    fireEvent.click(screen.getByRole('button', { name: '剪切' }));
    fireEvent.contextMenu(document.querySelector('.file-explorer-content'));
    fireEvent.click(screen.getByRole('button', { name: '粘贴' }));

    await waitFor(() => expect(onMoveItem).toHaveBeenCalledWith(
      { type: 'file', kind: 'file', key: undefined, id: 2 },
      1
    ));

    const initialCalls = desktopService.listFiles.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: '刷新' }));
    await waitFor(() => expect(desktopService.listFiles.mock.calls.length).toBeGreaterThan(initialCalls));
  });
});

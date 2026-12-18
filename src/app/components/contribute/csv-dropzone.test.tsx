import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FormProvider, useForm } from 'react-hook-form';
import { afterEach, describe, expect, it, vi } from 'vitest';

import CsvDropzone from './csv-dropzone';

const setTableData = vi.fn();

afterEach(() => {
  cleanup();
  setTableData.mockClear();
  vi.restoreAllMocks();
});

// Mock dependencies
vi.mock('posthog-js/react', () => ({
  usePostHog: () => ({ capture: vi.fn() }),
}));

vi.mock('@/app/services/bugsnag', () => ({
  initBugsnag: () => ({ notify: vi.fn() }),
}));

vi.mock('./contribution-state', () => ({
  useContributionStateStore: () => ({ setState: vi.fn() }),
}));

vi.mock('./table-state', () => ({
  useTableStateStore: () => ({
    getTableDimensions: () => ({ rows: 0, columns: 0 }),
    setTableData,
    setTableFileName: vi.fn(),
    tableFileName: null,
  }),
}));

function Wrapper({ children }: { children: React.ReactNode }) {
  const methods = useForm();
  return <FormProvider {...methods}>{children}</FormProvider>;
}

describe('CsvDropzone', () => {
  it('fills missing headings without replacing existing headings or data', async () => {
    const confirm = vi.spyOn(globalThis, 'confirm').mockReturnValue(true);
    render(
      <Wrapper>
        <CsvDropzone />
      </Wrapper>,
    );

    const file = new File(
      ['Ім’я, ,Колонка 2,\nОлена,Київ,1901,Народження,Примітка'],
      'records.csv',
      { type: 'text/csv' },
    );
    fireEvent.change(screen.getByLabelText('Оберіть файл CSV'), {
      target: { files: [file] },
    });

    expect(await screen.findByText('Файл готовий')).toBeInTheDocument();
    expect(confirm).toHaveBeenCalledExactlyOnceWith(
      'Виявлено колонки без заголовків. Додати до них автоматичні заголовки?',
    );
    expect(setTableData).toHaveBeenCalledExactlyOnceWith([
      ['Ім’я', 'Колонка 2 (2)', 'Колонка 2', 'Колонка 4', 'Колонка 5'],
      ['Олена', 'Київ', '1901', 'Народження', 'Примітка'],
    ]);
  });

  it('asks for a corrected CSV when automatic headings are declined', async () => {
    const confirm = vi.spyOn(globalThis, 'confirm').mockReturnValue(false);
    render(
      <Wrapper>
        <CsvDropzone />
      </Wrapper>,
    );

    const file = new File(['Ім’я,\nОлена,Київ'], 'records.csv', {
      type: 'text/csv',
    });
    fireEvent.change(screen.getByLabelText('Оберіть файл CSV'), {
      target: { files: [file] },
    });

    expect(
      await screen.findByText(
        'Додайте заголовки до всіх колонок і оберіть файл повторно.',
      ),
    ).toBeInTheDocument();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(setTableData).not.toHaveBeenCalled();
  });

  it('loads a CSV with complete headings without asking for confirmation', async () => {
    const confirm = vi.spyOn(globalThis, 'confirm').mockReturnValue(false);
    render(
      <Wrapper>
        <CsvDropzone />
      </Wrapper>,
    );

    const file = new File(['Ім’я,Місто\nОлена,Київ'], 'records.csv', {
      type: 'text/csv',
    });
    fireEvent.change(screen.getByLabelText('Оберіть файл CSV'), {
      target: { files: [file] },
    });

    expect(await screen.findByText('Файл готовий')).toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
    expect(setTableData).toHaveBeenCalledExactlyOnceWith([
      ['Ім’я', 'Місто'],
      ['Олена', 'Київ'],
    ]);
  });

  it('keeps the focused file input available to assistive technology', () => {
    render(
      <Wrapper>
        <CsvDropzone />
      </Wrapper>,
    );

    const input = screen.getByLabelText('Оберіть файл CSV', {
      selector: 'input',
    });
    input.focus();

    expect(input).toHaveFocus();
    expect(input.closest('[aria-hidden="true"]')).toBeNull();

    fireEvent(input, new Event('cancel'));
    expect(input).toHaveFocus();
    expect(input.closest('[aria-hidden="true"]')).toBeNull();
  });

  it('uses one labeled native file control without a wrapping button', () => {
    render(
      <Wrapper>
        <CsvDropzone />
      </Wrapper>,
    );

    const input = screen.getByLabelText('Оберіть файл CSV');
    expect(input).toHaveAttribute('type', 'file');
    expect(input).not.toHaveAttribute('tabindex', '-1');
    expect(input.closest('[role="button"]')).toBeNull();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('resets to idle state when file selection is cancelled via change event', () => {
    render(
      <Wrapper>
        <CsvDropzone />
      </Wrapper>
    );

    // Find the hidden file input
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toBeInTheDocument();

    // Simulate cancelling file selection (empty files array)
    fireEvent.change(input, { target: { files: [] } });

    // The dropzone should display the idle text
    expect(screen.getAllByText(/Перетягніть сюди файл CSV/i)[0]).toBeInTheDocument();
  });

  it('resets to idle state when file selection is cancelled via cancel event', () => {
    render(
      <Wrapper>
        <CsvDropzone />
      </Wrapper>
    );

    // Find the hidden file input
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toBeInTheDocument();

    // Simulate the cancel event fired by the browser when the file dialog is closed without selection
    fireEvent(input, new Event('cancel'));

    // The dropzone should display the idle text
    expect(screen.getAllByText(/Перетягніть сюди файл CSV/i)[0]).toBeInTheDocument();
  });
});

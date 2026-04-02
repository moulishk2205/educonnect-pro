import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import HomeScreen from '../screens/home/HomeScreen';
import AttendanceScreen from '../screens/attendance/AttendanceScreen';
import HomeworkScreen from '../screens/homework/HomeworkScreen';

jest.mock('../lib/api', () => ({
  academicApi: {
    attendance: jest.fn().mockResolvedValue({
      data: {
        data: {
          records: [
            { id: '1', date: '2026-03-10T00:00:00Z', status: 'PRESENT' },
            { id: '2', date: '2026-03-11T00:00:00Z', status: 'ABSENT' },
          ],
          summary: { total: 2, present: 1, absent: 1, late: 0, percentage: 50 },
        },
      },
    }),
    homework: jest.fn().mockResolvedValue({
      data: { data: [] },
    }),
    studentHomework: jest.fn().mockResolvedValue({
      data: {
        data: [
          {
            id: 'hw1',
            title: 'Chapter 5 Exercise',
            description: 'Complete all sums',
            dueDate: new Date(Date.now() + 86400000).toISOString(),
            subject: { name: 'Mathematics' },
            submissions: [],
          },
        ],
      },
    }),
  },
}));

jest.mock('../stores/childStore', () => ({
  useChildStore: () => ({
    activeChild: { id: 'student1', firstName: 'Arjun', lastName: 'Kumar', admissionNo: 'ADM001', sectionId: 'sec1' },
    children: [{ id: 'student1', firstName: 'Arjun', lastName: 'Kumar', admissionNo: 'ADM001' }],
    setActiveChild: jest.fn(),
  }),
}));

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('react-native-maps', () => 'MapView');

const wrapper = ({ children }: { children: React.ReactNode }) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

describe('HomeScreen', () => {
  it('renders greeting text', async () => {
    render(<HomeScreen />, { wrapper });
    expect(screen.getByText(/Good /i)).toBeTruthy();
  });

  it('renders all 6 widget tiles', async () => {
    render(<HomeScreen />, { wrapper });
    await waitFor(() => expect(screen.getByText('Homework')).toBeTruthy());
    expect(screen.getByText('Attendance')).toBeTruthy();
    expect(screen.getByText('Bus Tracking')).toBeTruthy();
    expect(screen.getByText('Fees')).toBeTruthy();
  });
});

describe('AttendanceScreen', () => {
  it('renders summary pills', async () => {
    render(<AttendanceScreen />, { wrapper });
    await waitFor(() => expect(screen.getByText('50%')).toBeTruthy());
    expect(screen.getByText('Present')).toBeTruthy();
    expect(screen.getByText('Absent')).toBeTruthy();
  });
});

describe('HomeworkScreen', () => {
  it('renders homework card in Pending tab', async () => {
    render(<HomeworkScreen />, { wrapper });
    await waitFor(() => expect(screen.getByText('Chapter 5 Exercise')).toBeTruthy());
    expect(screen.getByText('Mathematics')).toBeTruthy();
  });

  it('switches to Submitted tab', async () => {
    render(<HomeworkScreen />, { wrapper });
    const submittedTab = screen.getByText('Submitted');
    fireEvent.press(submittedTab);
    await waitFor(() => expect(screen.getByText('No submitted homework')).toBeTruthy());
  });
});

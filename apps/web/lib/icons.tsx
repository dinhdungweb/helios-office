import { forwardRef, type SVGProps } from "react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Activity01Icon,
  ArrowShrink02Icon,
  FolderOpenIcon,
  FullScreenIcon,
  HierarchyIcon,
  PencilEdit01Icon,
  ClipboardCheckIcon,
  DatabaseIcon,
  SearchAddIcon,
  SearchMinusIcon,
  SquareRootSquareIcon,
  HistoryIcon,
  Add01Icon,
  AddCircleIcon,
  Alert02Icon,
  AlertCircleIcon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowRight02Icon,
  ArrowTurnBackwardIcon,
  ArrowUp01Icon,
  ArrowUp02Icon,
  ArrowDown02Icon,
  ArrowUpRight01Icon,
  AppleIcon,
  Archive02Icon,
  ArchiveRestoreIcon,
  Attachment01Icon,
  BankIcon,
  BellIcon,
  BirthdayCakeIcon,
  BookOpen02Icon,
  Bookmark02Icon,
  Briefcase02Icon,
  BubbleChatIcon,
  Building03Icon,
  Calendar03Icon,
  CalendarCheckIcon,
  Call02Icon,
  Cancel01Icon,
  Certificate01Icon,
  ChartLineData01Icon,
  ChartNetworkIcon,
  Chatting01Icon,
  CheckIcon,
  CheckmarkCircle02Icon,
  ChevronDownIcon,
  CircleIcon,
  ClipboardListIcon,
  Clock01Icon,
  CircleDotIcon,
  CloudUploadIcon,
  Copy01Icon,
  DashboardSquare02Icon,
  Delete01Icon,
  DollarCircleIcon,
  DollarReceive01Icon,
  EaseCurveControlPointsIcon,
  EyeIcon,
  File02Icon,
  FileClockIcon,
  FileDownloadIcon,
  FileExportIcon,
  FileImportIcon,
  FitToScreenIcon,
  Flag02Icon,
  FlowConnectionIcon,
  FormIcon,
  FunnelIcon,
  Globe02Icon,
  GraduationCapIcon,
  HeartIcon,
  HelpCircleIcon,
  Refresh01Icon,
  Home03Icon,
  Home04Icon,
  IdIcon,
  ImageNotFound01Icon,
  InformationCircleIcon,
  LayoutTwoColumnIcon,
  LeftToRightListBulletIcon,
  LeftToRightListNumberIcon,
  Key01Icon,
  LanguageCircleIcon,
  Link02Icon,
  Login01Icon,
  Logout01Icon,
  MagicWand02Icon,
  Mail01Icon,
  MaleSymbolIcon,
  Medal03Icon,
  Megaphone02Icon,
  Menu01Icon,
  Mic01Icon,
  MinusSignIcon,
  Money03Icon,
  MoreHorizontalIcon,
  MoreVerticalIcon,
  News01Icon,
  PackageIcon,
  PencilEdit02Icon,
  PieChart01Icon,
  PinIcon,
  ReloadIcon,
  PlayIcon,
  PlayStoreIcon,
  Search01Icon,
  SealIcon,
  SecurityCheckIcon,
  SentIcon,
  Settings02Icon,
  Share05Icon,
  SlidersHorizontalIcon,
  SmileIcon,
  Speaker01Icon,
  SquareLock01Icon,
  StarIcon,
  Tag01Icon,
  Target02Icon,
  TextAlignLeft01Icon,
  TextBoldIcon,
  TextItalicIcon,
  TextUnderlineIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  UmbrellaIcon,
  Upload01Icon,
  UserCircleIcon,
  UserGroupIcon,
  UserIcon,
  UserMultiple02Icon,
  UserStatusIcon,
  Wallet02Icon
} from "@hugeicons/core-free-icons";

type LegacyWeight = "thin" | "light" | "regular" | "bold" | "fill" | "duotone";

export type IconProps = Omit<SVGProps<SVGSVGElement>, "color" | "strokeWidth"> & {
  color?: string;
  size?: string | number;
  strokeWidth?: number;
  weight?: LegacyWeight;
};

export type Icon = ReturnType<typeof createIcon>;

// The free icon set has no solid variant. 1Office shows the current item of the side rail with one, so an icon used there
// names its shapes to fill and its details to whiten; the rail's CSS reads data-part. Shapes go first, or they cover the details.
function createIcon(source: IconSvgElement, shapes: number[] = [], details: number[] = []) {
  const part = (name: string, indexes: number[]) => indexes.map((index) => [source[index][0], { ...source[index][1], "data-part": name }] as const);
  const icon = [...part("shape", shapes), ...source.filter((_, index) => !shapes.includes(index) && !details.includes(index)), ...part("detail", details)];
  return forwardRef<SVGSVGElement, IconProps>(function HugeIconAdapter(
    { size = 20, weight: _weight, strokeWidth = 1.7, ...props },
    ref
  ) {
    return <HugeiconsIcon ref={ref} icon={icon} size={size} strokeWidth={strokeWidth} {...props} />;
  });
}

const stroke = { stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5" } as const;

export const PayrollSheet = createIcon([
  ["path", { ...stroke, key: "0", d: "M7 2.5H17C18.6569 2.5 20 3.84315 20 5.5V18.5C20 20.1569 18.6569 21.5 17 21.5H7C5.34315 21.5 4 20.1569 4 18.5V5.5C4 3.84315 5.34315 2.5 7 2.5Z" }],
  ["path", { ...stroke, key: "1", d: "M7.5 7.5L8.5 8.5L10 6.5M13 7.5H16.5M7.5 12.25L8.5 13.25L10 11.25M13 12.25H16.5M7.5 17L8.5 18L10 16M13 17H16.5" }]
], [0], [1]);
export const ProductBox = createIcon([
  ["path", { ...stroke, key: "0", d: "M4 9H20V18C20 19.6569 18.6569 21 17 21H7C5.34315 21 4 19.6569 4 18V9Z" }],
  ["path", { ...stroke, key: "1", d: "M4 3.5H20C20.5523 3.5 21 3.94772 21 4.5V8C21 8.55228 20.5523 9 20 9H4C3.44772 9 3 8.55228 3 8V4.5C3 3.94772 3.44772 3.5 4 3.5Z" }],
  ["path", { ...stroke, key: "2", d: "M3 9H21M10 13.5H14" }]
], [0, 1], [2]);
export const PlusCircle = createIcon(AddCircleIcon);
export const ArrowRight = createIcon(ArrowRight02Icon);
export const ArrowUp = createIcon(ArrowUp02Icon);
export const ArrowDown = createIcon(ArrowDown02Icon);
export const ArrowBack = createIcon(ArrowTurnBackwardIcon);
export const ArrowsIn = createIcon(ArrowShrink02Icon);
export const ArrowsOut = createIcon(FullScreenIcon);
export const ArrowSquareOut = createIcon(ArrowUpRight01Icon);
export const Apple = createIcon(AppleIcon);
export const Archive = createIcon(Archive02Icon);
export const ArchiveRestore = createIcon(ArchiveRestoreIcon);
export const Bank = createIcon(BankIcon, [3, 4], [0]);
export const Bell = createIcon(BellIcon);
export const BookOpenText = createIcon(BookOpen02Icon, [0, 1, 2]);
export const BookmarkSimple = createIcon(Bookmark02Icon);
export const Briefcase = createIcon(Briefcase02Icon, [1, 3], [2]);
export const Buildings = createIcon(Building03Icon);
export const Cake = createIcon(BirthdayCakeIcon);
export const CalendarBlank = createIcon(Calendar03Icon, [1], [2, 3]);
export const CalendarCheck = createIcon(CalendarCheckIcon, [2], [1, 3]);
export const CaretDown = createIcon(ChevronDownIcon);
export const CaretLeft = createIcon(ArrowLeft01Icon);
export const CaretRight = createIcon(ArrowRight01Icon);
export const CaretUp = createIcon(ArrowUp01Icon);
export const Certificate = createIcon(Certificate01Icon);
export const ChartLineUp = createIcon(ChartLineData01Icon);
export const ChartLineSquare = createIcon(Activity01Icon, [0], [1]);
export const ChatCircle = createIcon(BubbleChatIcon);
export const ChatCircleText = createIcon(Chatting01Icon);
export const Check = createIcon(CheckIcon);
export const CheckCircle = createIcon(CheckmarkCircle02Icon, [0], [1]);
export const Circle = createIcon(CircleIcon);
export const ClipboardText = createIcon(ClipboardListIcon, [5], [0, 1, 2, 3, 4]);
export const Clock = createIcon(Clock01Icon, [0], [1]);
export const CircleDot = createIcon(CircleDotIcon);
export const CloudUpload = createIcon(CloudUploadIcon);
export const Columns = createIcon(LayoutTwoColumnIcon);
export const ClipboardCheck = createIcon(ClipboardCheckIcon);
export const Database = createIcon(DatabaseIcon);
export const FormulaRoot = createIcon(SquareRootSquareIcon);
export const History = createIcon(HistoryIcon);
export const ZoomIn = createIcon(SearchAddIcon);
export const ZoomOut = createIcon(SearchMinusIcon);
export const Copy = createIcon(Copy01Icon);
export const CurrencyDollar = createIcon(DollarCircleIcon, [0], [1]);
export const CurvePath = createIcon(EaseCurveControlPointsIcon);
export const DotsThree = createIcon(MoreHorizontalIcon);
export const DotsThreeVertical = createIcon(MoreVerticalIcon);
export const EnvelopeSimple = createIcon(Mail01Icon, [1], [0]);
export const Eye = createIcon(EyeIcon);
export const Export = createIcon(FileExportIcon);
export const FileText = createIcon(File02Icon, [2], [0, 1]);
export const FormTemplate = createIcon(FormIcon);
export const FileClock = createIcon(FileClockIcon, [2, 0], [1]);
export const FileDownload = createIcon(FileDownloadIcon);
export const FileImport = createIcon(FileImportIcon);
export const Flag = createIcon(Flag02Icon);
export const FitToScreen = createIcon(FitToScreenIcon);
export const FlowArrow = createIcon(ChartNetworkIcon, [0, 1, 2]);
export const FlowConnection = createIcon(FlowConnectionIcon);
export const FunnelSimple = createIcon(FunnelIcon);
export const GearSix = createIcon(Settings02Icon, [1], [0]);
export const GenderMale = createIcon(MaleSymbolIcon);
export const GlobeHemisphereWest = createIcon(Globe02Icon);
export const GraduationCap = createIcon(GraduationCapIcon);
export const Heart = createIcon(HeartIcon);
export const Refresh = createIcon(Refresh01Icon);
export const HelpCircle = createIcon(HelpCircleIcon);
export const FolderOpen = createIcon(FolderOpenIcon);
export const Hierarchy = createIcon(HierarchyIcon);
export const House = createIcon(Home04Icon, [0], [1]);
export const HouseLine = createIcon(Home03Icon);
export const IdentificationBadge = createIcon(IdIcon, [1, 2], [0]);
export const ImageBroken = createIcon(ImageNotFound01Icon);
export const Info = createIcon(InformationCircleIcon);
export const Key = createIcon(Key01Icon);
export const Language = createIcon(LanguageCircleIcon);
export const LinkSimple = createIcon(Link02Icon);
export const Lock = createIcon(SquareLock01Icon);
export const Login = createIcon(Login01Icon);
export const Logout = createIcon(Logout01Icon);
export const List = createIcon(Menu01Icon);
export const ListBullets = createIcon(LeftToRightListBulletIcon);
export const ListNumbers = createIcon(LeftToRightListNumberIcon);
export const MagicWand = createIcon(MagicWand02Icon, [1]);
export const MagnifyingGlass = createIcon(Search01Icon);
export const Medal = createIcon(Medal03Icon);
export const Megaphone = createIcon(Megaphone02Icon);
export const Microphone = createIcon(Mic01Icon);
export const Minus = createIcon(MinusSignIcon);
export const Money = createIcon(Money03Icon);
export const MoneyWavy = createIcon(DollarReceive01Icon);
export const Network = createIcon(ChartNetworkIcon, [0, 1, 2]);
export const News = createIcon(News01Icon);
export const Package = createIcon(PackageIcon);
export const PaperPlaneTilt = createIcon(SentIcon);
export const Paperclip = createIcon(Attachment01Icon);
export const PencilLine = createIcon(PencilEdit01Icon);
export const PencilSimple = createIcon(PencilEdit02Icon);
export const Phone = createIcon(Call02Icon, [0]);
export const PieChart = createIcon(PieChart01Icon, [0, 1]);
export const Pin = createIcon(PinIcon);
export const Play = createIcon(PlayIcon);
export const PlayStore = createIcon(PlayStoreIcon);
export const Plus = createIcon(Add01Icon);
export const Reload = createIcon(ReloadIcon);
export const SealCheck = createIcon(SealIcon);
export const ShareFat = createIcon(Share05Icon);
export const ShieldCheck = createIcon(SecurityCheckIcon);
export const SlidersHorizontal = createIcon(SlidersHorizontalIcon);
export const Smiley = createIcon(SmileIcon);
export const SpeakerHigh = createIcon(Speaker01Icon);
export const SquaresFour = createIcon(DashboardSquare02Icon);
export const Star = createIcon(StarIcon);
export const Tag = createIcon(Tag01Icon);
export const Target = createIcon(Target02Icon);
export const TextAlignLeft = createIcon(TextAlignLeft01Icon);
export const TextB = createIcon(TextBoldIcon);
export const TextItalic = createIcon(TextItalicIcon);
export const TextUnderline = createIcon(TextUnderlineIcon);
export const ThumbsDown = createIcon(ThumbsDownIcon);
export const ThumbsUp = createIcon(ThumbsUpIcon);
export const Trash = createIcon(Delete01Icon);
export const Umbrella = createIcon(UmbrellaIcon);
export const UploadSimple = createIcon(Upload01Icon);
export const User = createIcon(UserIcon, [0, 1]);
export const UserCircle = createIcon(UserCircleIcon);
export const UserStatus = createIcon(UserStatusIcon);
export const Users = createIcon(UserGroupIcon, [0, 1, 2, 3, 4, 5]);
export const UsersThree = createIcon(UserMultiple02Icon);
export const Wallet = createIcon(Wallet02Icon);
export const Warning = createIcon(Alert02Icon);
export const WarningCircle = createIcon(AlertCircleIcon, [0], [1, 2]);
export const X = createIcon(Cancel01Icon);

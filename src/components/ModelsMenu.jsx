import { useSelector, useDispatch } from "react-redux";
import { Button, Col, Dropdown, Menu, Row, Skeleton, Modal, Form, theme, Empty, message } from "antd";
import { useParams, useNavigate, useMatches } from "react-router-dom";
import { LOAD_STATUSES } from "../GLOBAL";
import { useEffect, useRef } from "react";
import { createModel, deleteModel, exportModel, importModel, loadModels, mergeModel } from "../redux/stores/modelsStore";
import { loadResourceTypes } from "../redux/stores/resourceTypesStore";
import { loadResources } from "../redux/stores/resourcesStore";
import { loadTemplates } from "../redux/stores/templatesStore";
import { loadTemplateUsages } from "../redux/stores/templateUsagesStore";
import { loadFuncs } from "../redux/stores/funcsStore";
import { loadImports } from "../redux/stores/importsStore";
import { download } from "../utils/DownloadText";

import "./ModelsMenu.css";
import { CopyOutlined, DashOutlined, DeleteOutlined, DownloadOutlined, PlusCircleFilled, PlusOutlined, SaveOutlined, UploadOutlined } from "@ant-design/icons";
import CreateModelForm from "./models/forms/CreateModelForm";

export default () => {
    const dispatch = useDispatch();
    const [modal, contextHandler] = Modal.useModal();
    const models = useSelector((state) => state.models);
    const params = useParams();
    const currentModelId = params.modelId;
    const navigate = useNavigate();
    const [createForm] = Form.useForm();
    const matches = useMatches();
    const createOpen = Boolean(matches.find((match) => /models\/new/g.test(match.pathname)));
    const fileInputRef = useRef(null);
    const fileActionRef = useRef(null);

    const {
        token: { colorInfoText },
    } = theme.useToken();

    const dropDownItems = [
        {
            key: "export",
            label: "Трансляция",
            icon: <SaveOutlined />,
        },
        {
            key: "downloadJson",
            label: "Скачать JSON",
            icon: <DownloadOutlined />,
        },
        {
            key: "duplicate",
            label: "Дублировать",
            icon: <CopyOutlined />,
        },
        {
            key: "mergeJson",
            label: "Дозагрузить из JSON",
            icon: <UploadOutlined />,
        },
        {
            key: "delete",
            label: "Удалить",
            icon: <DeleteOutlined />,
            danger: true,
        },
    ];

    const handleExport = (model) => {
        navigate(`/evaluate/translation/${model.id}`);
    };

    const handleDownloadJson = async (model) => {
        try {
            const data = await dispatch(exportModel(model.id)).unwrap();
            download(`${model.name}.json`, JSON.stringify(data, null, 2));
            message.success("Модель сохранена в JSON-файл");
        } catch (e) {
            message.error(e?.message || "Не удалось сохранить модель в JSON");
        }
    };

    const handleImportModel = () => {
        fileActionRef.current = { type: "import" };
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
            fileInputRef.current.click();
        }
    };

    const handleMergeModel = (model) => {
        fileActionRef.current = { type: "merge", model };
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
            fileInputRef.current.click();
        }
    };

    const handleFileChange = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        const action = fileActionRef.current;
        fileActionRef.current = null;
        if (!file || !action) {
            return;
        }

        let modelData;
        try {
            modelData = JSON.parse(await file.text());
        } catch (e) {
            message.error(`Не удалось прочитать JSON-файл: ${e.message}`);
            return;
        }
        if (!modelData || typeof modelData !== "object" || Array.isArray(modelData)) {
            message.error("Файл должен содержать JSON-объект с описанием модели");
            return;
        }
        if (typeof modelData.name !== "string" || !modelData.name.trim()) {
            message.error("В JSON-файле не указано название модели");
            return;
        }

        try {
            if (action.type === "import") {
                const result = await dispatch(importModel(modelData)).unwrap();
                message.success(`Модель «${modelData.name}» загружена`);
                navigate(`/models/${result.id}`);
            } else if (action.type === "merge") {
                const model = action.model;
                await dispatch(mergeModel({ modelId: model.id, modelData })).unwrap();
                if (parseInt(params.modelId) === model.id) {
                    await Promise.all([
                        dispatch(loadResourceTypes(model.id)),
                        dispatch(loadResources(model.id)),
                        dispatch(loadTemplates(model.id)),
                        dispatch(loadTemplateUsages(model.id)),
                        dispatch(loadFuncs(model.id)),
                        dispatch(loadImports(model.id)),
                    ]);
                }
                message.success(`Сущности дозагружены в модель «${model.name}»`);
            }
        } catch (e) {
            message.error(e?.message || "Не удалось загрузить модель из JSON");
        }
    };

    const handleDelete = async (model) => {
        await dispatch(deleteModel(model.id));
        if (params.modelId === model.id.toString()) {
            navigate("/");
        }
    };

    const confirmDelete = (model) =>
        modal.confirm({
            title: "Удаление имитационной модели",
            content: (
                <>
                    Удалить имитационную модель <b>{model.name}?</b>
                </>
            ),
            okText: "Удалить",
            cancelText: "Отмена",
            icon: <DeleteOutlined />,
            onOk: () => handleDelete(model),
        });

    const dropdownHandlers = {
        export: handleExport,
        downloadJson: handleDownloadJson,
        duplicate: (model) => console.log(model),
        mergeJson: handleMergeModel,
        delete: confirmDelete,
    };

    const handleCreate = async (form) => {
        const data = await form.validateFields();
        const result = await dispatch(createModel(data));
        navigate(`/models/${result.payload.id}`);
    };

    const confirmCreateModel = async () => {
        try {
            await modal.confirm({
                title: "Создание имитационной модели",
                content: <CreateModelForm form={createForm} layout="vertical" models={models.data} />,
                onOk: () => handleCreate(createForm),
                okText: "Создать",
                cancelText: "Отмена",
                closable: true,
                icon: <PlusCircleFilled style={{ color: colorInfoText }} />,
            });
        } catch (e) {}
    };

    const items = models?.data?.map((model) => ({
        key: model.id.toString(),
        label: (
            <Row style={{ width: "100%" }} gutter={10}>
                <Col flex="auto">{model.name}</Col>
                <Col>
                    <Dropdown
                        trigger={["click"]}
                        menu={{
                            items: dropDownItems,
                            onClick: ({ key, domEvent }) => {
                                domEvent.stopPropagation();
                                dropdownHandlers[key](model);
                            },
                        }}
                    >
                        <Button size="small" icon={<DashOutlined />} onClick={(e) => e.stopPropagation()} />
                    </Dropdown>
                </Col>
            </Row>
        ),
    }));

    useEffect(() => {
        if (models.status !== LOAD_STATUSES.SUCCESS) {
            dispatch(loadModels());
        }
    }, []);

    useEffect(() => {
        if (createOpen) {
            setTimeout(confirmCreateModel, 500);
        }
    }, [createOpen]);

    return models.status === LOAD_STATUSES.SUCCESS ? (
        <div className="sider-model-menu-wrapper">
            <input ref={fileInputRef} type="file" accept=".json,application/json" style={{ display: "none" }} onChange={handleFileChange} />
            <div>
                {items?.length ? (
                    <Menu onSelect={({ key }) => navigate(`/models/${key}`)} className="sider-model-menu" selectedKeys={[currentModelId]} items={items} />
                ) : (
                    <div className="sider-empty">
                        <Empty description="Файлов ИМ не создано" />
                    </div>
                )}
            </div>
            <div style={{ marginBottom: 10 }}>
                <Button icon={<PlusOutlined />} onClick={confirmCreateModel} style={{ width: "100%" }}>
                    Создать модель
                </Button>
            </div>
            <div>
                <Button icon={<UploadOutlined />} onClick={handleImportModel} style={{ width: "100%" }}>
                    Загрузить модель
                </Button>
            </div>
            {contextHandler}
        </div>
    ) : (
        <div className="sider-model-menu-wrapper" style={{ background: "white" }}>
            <Skeleton active />
        </div>
    );
};
